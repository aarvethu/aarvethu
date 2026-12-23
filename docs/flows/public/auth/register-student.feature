@flow:AUTH-REGISTER-STUDENT @role:public @ui-verified
Feature: Create a student account
  As a new student I want to create an account so that I can save colleges, compare them and apply.

  Background:
    Given I am signed out and I open the "Create account" page

  Scenario: Student creates an account
    Then I see "Create your student account" and "Enter your details to create your account."
    When I fill "Full name", "Email (your Google account)" and "Mobile number"
    And I verify my mobile with the code from "Verification code"
    And I tick the terms checkbox
    And I choose "Create account"
    Then I see "Creating account..." while it saves
    And I am signed in as a student

  Scenario: Student leaves fields empty or invalid
    When I submit without a valid email
    Then I see "Enter a valid email address."
    And without a name I see "Enter your name."
    And with a short mobile number I see "Enter a valid 10-digit Indian mobile number."
    And without ticking the terms I see "Please accept the terms to continue."

  Scenario: Student does not enter the mobile code
    When I choose to verify my mobile without typing the code
    Then I see "Enter the code sent to your mobile."

  Scenario: Student already has an account
    Given I am signed in
    When I open the "Create account" page
    Then I see "You're signed in" with "Go to my console"
    And no new account can be created

  Scenario: Registration fails
    Given the details cannot be saved
    Then I see the reason, or "Registration failed" when none is given
