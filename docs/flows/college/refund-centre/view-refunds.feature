@flow:COLL-REFUND-CENTRE @role:college @ui-verified
Feature: View and act on refund requests
  As a college partner I want to see refund requests on my applications and act on them so that students get their money back.

  Background:
    Given I am signed in as a college partner and I open the "Compliance" tab of the college console

  Scenario: College sees refund requests
    Then I see "Refund centre" with the refund requests on my applications
    And each request shows the application, the amount and its status

  Scenario: No refund requests
    Then I see "No refund requests" with "Refund requests on your applications appear here."

  Scenario: College acts on a request
    When I choose the action on a pending refund request
    Then the request moves to its new status
    And the student sees the update
