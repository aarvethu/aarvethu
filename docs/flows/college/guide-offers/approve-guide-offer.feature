@flow:COLL-GUIDE-OFFER-APPROVE @role:college @ui-verified
Feature: Approve a guide offer
  As a college partner I want to approve a fee concession proposed by a guide so that students see it on my profile.

  Background:
    Given I am signed in as a college partner and I open the "Guide Offers" tab of the college console

  Scenario: College approves an offer
    Then I see the offer with "Official fee", "Concession" and "Student payable"
    When I choose "Approve offer"
    Then the offer becomes approved
    And the approved concession appears on my public college profile

  Scenario: College cancels the dialog
    When I choose "Approve offer" and then "Cancel"
    Then the offer stays pending
    And nothing changes on my profile

  Scenario: Approving fails
    Given the offer cannot be approved
    Then I see the reason in a message
    And the offer stays pending
