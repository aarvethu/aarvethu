@flow:PUB-GUIDES-ASK @role:public @ui-verified
Feature: Send a guidance request to a chosen guide
  As a student I want to send a free guidance request for a college so that a guide can help me.

  Background:
    Given I am signed in as a student and I have chosen a college on the "Get Guidance" page

  Scenario: Student sends a guidance request
    When I choose a guide and write my question
    And I choose "Send request — free"
    Then I see "Sending…" while it sends
    And my request appears under "My requests" with the status "Waiting for a consultant"

  Scenario: Student cancels a waiting request
    Given my request shows "Waiting for a consultant"
    When I choose "Cancel request"
    Then the request is cancelled and leaves the waiting list

  Scenario: Student follows the privacy rules
    Then I am told that my number stays private until I grant access to a guide
    And I see that guidance does not guarantee admission

  Scenario: Visitor without an account opens the Guides page
    Given I am signed out
    When I choose "Ask a Guide"
    Then the "Ask a Guide" form opens where I share my name, mobile and verified email
    And I am told "Your profile and phone remain private until you grant access."
