@flow:COLL-APPS-OFFER @role:college @ui-verified
Feature: Send an offer to an applicant
  As a college partner I want to send an offer to an applicant so that they can accept and pay the admission fee.

  Background:
    Given I am signed in as a college partner and I open the "Applications" tab of the college console

  Scenario: College sends an offer
    When I choose "View details" or "Review" on an application
    And I choose "Issue offer"
    Then I fill the fee details and the offer details
    And I confirm "Issue offer"
    Then the application moves to the offer stage
    And the student sees the offer in their applications

  Scenario: Offer cannot be issued
    Given the application is already closed or an offer exists
    Then the offer cannot be issued again
    And I see the reason

  Scenario: Application is for another college
    Given the application belongs to another college
    When I try to open or act on it
    Then I do not see its details and no offer is sent
