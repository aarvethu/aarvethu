@flow:STU-GUIDES-CANCEL @role:student @ui-verified
Feature: Cancel a guidance request
  As a student I want to cancel a request that is still waiting so that guides stop working on it.

  Background:
    Given I am signed in as a student and I have a guidance request showing "Waiting for a consultant"

  Scenario: Student cancels a waiting request
    When I choose the cancel control on that request
    Then the request status changes to "Cancelled"
    And the guide can no longer accept it

  Scenario: Request was already accepted
    Given a guide has already accepted my request
    Then the cancel control is not available
    And the request stays active

  Scenario: Cancelling fails
    Given the request cannot be cancelled
    Then I see the reason in a message
    And the request still shows "Waiting for a consultant"
