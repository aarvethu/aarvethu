@flow:PUB-HOME-ASK-GUIDE @role:public @ui-verified
Feature: Ask a guide for guidance without an account
  As a visitor I want to leave my details for a guide callback so that someone can help me before I sign up.

  Background:
    Given I am signed out and I open the landing page

  Scenario: Visitor sends a guidance request
    When I choose "Ask a Guide"
    Then the "Ask a Guide" dialog opens with the note "We use your details only to connect you with a Student Expert. No spam."
    And I fill "Your name" and "Mobile number" and verify my "Email"
    And I choose "Send request"
    Then the dialog thanks me: "Thanks — a verified consultant will reach out to you shortly. Create your free account to track your request and grant access when you are ready."
    And I can choose "Create account" to open the login page or choose "Close"

  Scenario: Visitor leaves the name empty
    When I choose "Send request" without a name
    Then I see "Please tell us your name."

  Scenario: Visitor enters an invalid mobile number
    When I enter a mobile number that is not 10 digits
    And I choose "Send request"
    Then I see "Enter a valid 10-digit mobile number."

  Scenario: Visitor has not verified the email
    When I fill the name and mobile but do not verify the email
    Then the "Send request" button stays disabled
    And if the request is attempted anyway I see "Please verify your email before sending."

  Scenario: Sending fails
    Given the request cannot be sent
    When I choose "Send request"
    Then I see "Something went wrong. Please try again."
    And I can try again
